# Front, entrega 1: base e login. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entrar e sair do TicketTracker pelo navegador, com a identidade das vias, em um front servido pela própria API.

**Architecture:** SPA em Svelte, em `web/`, compilada pelo Vite para `web/dist`. `createApp` recebe essa pasta como parâmetro opcional e a serve. Regras de rota, erro e desenho ficam em arquivos `.ts` sem DOM, testados com `bun test`; os fluxos são testados com Playwright contra a API real.

**Tech Stack:** Svelte 5, Vite 8, Eden 1.4, Archivo variável, Playwright 1.66, sobre Bun 1.5, Elysia 1.4 e PostgreSQL 17.

**Spec:** `docs/superpowers/specs/2026-12-25-front-design.md` (visual: `2026-12-25-front-mockup.html`, nível "Bem vivas")

## Global Constraints
- As regras e os formatos da API não mudam. Sem o parâmetro `web`, `createApp` se comporta como hoje.
- O front importa de `src/` só com `import type`.
- Cores: bancada `#93A8A0`, branca `#FAFCFD`, amarela `#FFE27A`, carbono `#25318A`, impresso `#2F6157`, numerador `#C3202F`.
- Letra: só Archivo variável, de `@fontsource-variable/archivo/wdth.css`; nada carregado de fora.
- Senha e token nunca em `localStorage`, na URL ou em log.
- Textos em português, frase com inicial maiúscula só na primeira palavra; nada de rótulo todo em maiúsculas fora dos carimbos.
- Com `prefers-reduced-motion`, nenhuma animação. Foco sempre visível. Contraste mínimo de 4,5:1.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit a partir da tarefa em que existem.
- Branch: `feat/front-base`, criada a partir de `docs/design-front`.

## Review Focus
1. **`/entrar?volta=` apontando para outro site** (`//site.com`, `https:…`, `/\site.com`): é ignorado e a pessoa vai para a tela inicial (Tarefa 2).
2. **Sessão que vence com a tela aberta:** vai para o login e volta ao mesmo endereço (Tarefa 4).
3. **API fora do ar ao abrir o front:** mensagem com "Tentar de novo", nunca tela em branco nem o login (Tarefa 4).
4. **Dois cliques em Entrar:** uma requisição só, porque cada uma conta para o limite de 5 tentativas (Tarefa 4).
5. **Voltar do navegador depois de sair:** continua em `/entrar`, sem mostrar dados da sessão anterior (Tarefa 4).

## O que já foi verificado em um ensaio
- Vite e Playwright rodam com `bun --bun`, sem Node.
- `svelte-check` com TypeScript 7 exige **Node** e `@sveltejs/ts-content-mapper`; com os dois, acusa erros dentro de `.svelte`.
- O Chromium do Playwright precisa de `playwright install --with-deps` (cerca de 40 s).
- `bun test` pega arquivos `.spec.ts`; por isso os testes de tela terminam em `.e2e.ts`.

## Ambiente
O codespace atual não tem Node nem as bibliotecas do Chromium. Antes da Tarefa 1, instale o Node 24; as bibliotecas vêm com o `playwright install --with-deps` da Tarefa 4. Codespaces novos recebem os dois pelo devcontainer.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `src/web.ts` | Rotas que servem o front compilado |
| `web/index.html`, `web/vite.config.ts`, `web/tsconfig.json` | Entrada e configuração do front |
| `web/src/main.ts`, `web/src/App.svelte` | Montagem e escolha da tela |
| `web/src/estilo.css` | Cores, letra e base |
| `web/src/lib/rotas.ts` | Endereços, perfis e redirecionamentos (sem DOM) |
| `web/src/lib/erros.ts` | Resposta da API para texto de tela (sem DOM) |
| `web/src/lib/contorno.ts` | Contorno da folha e do botão (sem DOM) |
| `web/src/lib/api.ts` | Cliente Eden |
| `web/src/lib/sessao.svelte.ts` | Usuário atual, entrar, sair |
| `web/src/lib/navegacao.svelte.ts` | Caminho atual e histórico do navegador |
| `web/src/componentes/Folha.svelte`, `BotaoCaneta.svelte`, `Cabecalho.svelte` | Peças visuais |
| `web/src/telas/Entrar.svelte`, `EmBreve.svelte`, `SemConexao.svelte` | Telas desta entrega |
| `scripts/dev.ts` | Sobe a API e o Vite juntos |
| `playwright.config.ts`, `tests/e2e/servidor.ts`, `tests/e2e/entrar.e2e.ts` | Testes de tela |

---

### Tarefa 1: Front compilado e servido pela API

**Files:**
- Create: `src/web.ts`, `web/index.html`, `web/vite.config.ts`, `web/tsconfig.json`, `web/src/main.ts`, `web/src/App.svelte`, `scripts/dev.ts`
- Modify: `src/app.ts`, `src/index.ts`, `package.json`, `.gitignore`, `.devcontainer/devcontainer.json`
- Test: `tests/web.test.ts`

**Interfaces:**
- Produces:
  - `webRoutes(pasta: string): Elysia` em `src/web.ts`
  - `createApp({ db, cookieSeguro, web }: { db: Db; cookieSeguro: boolean; web?: string })`
  - `export type App = ReturnType<typeof createApp>` em `src/app.ts`
  - scripts `dev`, `dev:api`, `build`, `typecheck`

- [ ] **Passo 1: Instalar as dependências**

```bash
bun add -E @elysiajs/eden@1.4.9 @fontsource-variable/archivo@5.3.1
bun add -dE svelte@5.63.0 vite@8.4.6 @sveltejs/vite-plugin-svelte@7.4.0 svelte-check@4.8.2 @sveltejs/ts-content-mapper@0.2.2
```

- [ ] **Passo 2: Escrever os testes que falham**, em `tests/web.test.ts`. Use uma pasta temporária com `index.html` (`<title>front</title>`) e `assets/app-abc.js`, sem depender do build, e o banco inalcançável de `tests/app.test.ts`.

```ts
test.each(["/", "/entrar", "/fila", "/canhotos", "/abrir", "/ficha/48", "/contas", "/senha"])(
  "%s devolve a página do front, sem cache", async (caminho) => {
    const res = await get(caminho);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("text/html");
    expect(res.headers.get("cache-control")).toBe("no-cache");
  });

test("arquivos compilados ficam em cache por um ano", async () => {
  const res = await get("/assets/app-abc.js");
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
});

test.each(["/assets/nada.js", "/assets/..%2findex.html", "/nao-existe"])(
  "%s responde 404 em JSON", async (caminho) => {
    const res = await get(caminho);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toStartWith("application/json");
  });

test("as rotas da API continuam respondendo JSON", async () => {
  expect(await (await get("/health")).json()).toEqual({ status: "ok" });
  expect((await get("/chamados")).status).toBe(401);
});

test("sem a pasta do front, / responde 404", async () => { /* createApp sem `web` */ });
test("o front não aparece na documentação OpenAPI", async () => { /* nenhum caminho começa com /assets nem é "/fila" */ });
```

- [ ] **Passo 3: Ver falhar.** `bun test tests/web.test.ts`. Esperado: 404 onde se espera 200.

- [ ] **Passo 4: Implementar `webRoutes` e o parâmetro `web`.** Uma rota GET por endereço da tabela de telas do design. Os arquivos saem de `/assets/:arquivo`, aceitando só nomes que casem com `^[\w-][\w.-]*$`. Todas com `detail: { hide: true }`. Em `src/index.ts`, passe `web: "web/dist"` se `web/dist/index.html` existir.

- [ ] **Passo 5: Ver passar.** `bun test tests/web.test.ts`. Esperado: tudo verde.

- [ ] **Passo 6: Criar o esqueleto de `web/`**, com `App.svelte` mostrando só um `<h1>TicketTracker</h1>`.
  - `index.html`: `lang="pt-BR"`, `<title>TicketTracker</title>`, `viewport` e `<div id="app">`.
  - `vite.config.ts`: `root` na própria pasta, `outDir: "dist"`, servidor em `127.0.0.1:5173` com `strictPort`, `allowedHosts: [".app.github.dev"]` e proxy de `/auth`, `/usuarios`, `/chamados`, `/health` e `/openapi` para `http://127.0.0.1:3000`.
  - `tsconfig.json`: estende o da raiz; `lib` com DOM; `types: ["bun", "vite/client", "svelte"]`; `contentMappers: [{ "package": "@sveltejs/ts-content-mapper" }]` no nível principal.

- [ ] **Passo 7: Ajustar scripts e ambiente**

```json
"dev": "bun scripts/dev.ts",
"dev:api": "bun --watch src/index.ts",
"build": "bun --bun vite build --config web/vite.config.ts",
"typecheck": "tsc --noEmit && svelte-check --tsconfig web/tsconfig.json"
```

  - `scripts/dev.ts`: inicia `dev:api` e o Vite com a saída no terminal; quando um termina ou chega SIGINT/SIGTERM, encerra o outro. Imprime `Front em http://localhost:5173`.
  - `.gitignore`: `web/dist/`, `test-results/`, `playwright-report/`.
  - `devcontainer.json`: feature `ghcr.io/devcontainers/features/node:1` com `"version": "24"`; porta 5173 com o rótulo "Front".

- [ ] **Passo 8: Verificar.** `bun run build && bun run typecheck && bun run test` passam. `bun run start` mostra o título em `http://localhost:3000/fila`; `bun run dev` mostra o mesmo em `http://localhost:5173/fila` e, ao parar, libera as portas 3000 e 5173.

- [ ] **Passo 9: Commit.** `feat: serve o front pela API`

---

### Tarefa 2: Regras de rota e de erro

**Files:**
- Create: `web/src/lib/rotas.ts`, `web/src/lib/erros.ts`
- Modify: `tests/web.test.ts`
- Test: `tests/web/rotas.test.ts`, `tests/web/erros.test.ts`

**Interfaces:**
- Produces, em `rotas.ts`:
  - `type Usuario = Static<typeof usuarioModel>` e `type Perfil = Usuario["perfil"]`
  - `type Tela = "entrar" | "fila" | "canhotos" | "abrir" | "ficha" | "contas" | "senha"`
  - `CAMINHOS: string[]`, os endereços de exemplo, incluindo `/` e `/ficha/1`
  - `telaInicial(perfil: Perfil): string`
  - `resolver(caminho: string, usuario: Usuario | null): { tela: Tela; id?: number } | { ir: string }`
  - `destinoSeguro(volta: string | null, perfil: Perfil): string`
  - `linksDoMenu(perfil: Perfil): { texto: string; caminho: string }[]`
- Produces, em `erros.ts`:
  - `mensagemDeErro(status: number, corpo: unknown, retryAfter: string | null): string`; status `0` significa sem rede

- [ ] **Passo 1: Escrever os testes de `rotas.ts`**

```ts
test.each([["atendente", "/fila"], ["admin", "/fila"], ["solicitante", "/canhotos"]] as const)(
  "a tela inicial de %s é %s", (perfil, caminho) => {
    expect(telaInicial(perfil)).toBe(caminho);
    expect(resolver("/", com(perfil))).toEqual({ ir: caminho });
    expect(resolver("/entrar", com(perfil))).toEqual({ ir: caminho });
  });

test("sem sessão, guarda o destino", () => {
  expect(resolver("/entrar", null)).toEqual({ tela: "entrar" });
  expect(resolver("/ficha/48", null)).toEqual({ ir: "/entrar?volta=%2Fficha%2F48" });
  expect(resolver("/", null)).toEqual({ ir: "/entrar" });
});

test.each([
  ["solicitante", "/fila"], ["solicitante", "/contas"], ["atendente", "/contas"],
  ["atendente", "/abrir"], ["admin", "/canhotos"],
] as const)("%s não abre %s", (perfil, caminho) => {
  expect(resolver(caminho, com(perfil))).toEqual({ ir: telaInicial(perfil) });
});

test("a ficha exige um número válido", () => {
  expect(resolver("/ficha/48", com("solicitante"))).toEqual({ tela: "ficha", id: 48 });
  for (const ruim of ["abc", "0", "1.5", "-1", "2147483648", ""])
    expect(resolver(`/ficha/${ruim}`, com("admin"))).toEqual({ ir: "/fila" });
});

test.each(["//site.com", "https://site.com", "/\\site.com", "javascript:alert(1)", "/entrar", "/nao-existe", "/contas", null])(
  "volta=%p é ignorado", (volta) => expect(destinoSeguro(volta, "atendente")).toBe("/fila"));

test("volta para um endereço permitido", () => expect(destinoSeguro("/ficha/48", "atendente")).toBe("/ficha/48"));

test("o menu mostra só o que o perfil acessa", () => {
  const textos = (p: Perfil) => linksDoMenu(p).map((l) => l.texto);
  expect(textos("solicitante")).toEqual(["Meus chamados", "Abrir chamado", "Trocar senha"]);
  expect(textos("atendente")).toEqual(["Fila", "Trocar senha"]);
  expect(textos("admin")).toEqual(["Fila", "Contas", "Trocar senha"]);
});
```

- [ ] **Passo 2: Escrever os testes de `erros.ts`**

```ts
test.each([
  [401, { erro: "E-mail ou senha inválidos" }, null, "E-mail ou senha inválidos"],
  [403, { erro: "Esta conta está desativada. Procure um administrador" }, null, "Esta conta está desativada. Procure um administrador"],
  [429, { erro: "x" }, "840", "Muitas tentativas. Tente de novo em 14 minutos"],
  [429, { erro: "x" }, "30", "Muitas tentativas. Tente de novo em 1 minuto"],
  [429, { erro: "x" }, null, "Muitas tentativas. Tente de novo em alguns minutos"],
  [422, { erro: "Dados inválidos", campos: ["email"] }, null, "Confira os campos destacados"],
  [500, { erro: "Erro interno" }, null, "O servidor não conseguiu responder. Tente de novo"],
  [502, "<html>", null, "O servidor não conseguiu responder. Tente de novo"],
  [0, null, null, "Sem conexão com o servidor. Verifique a internet e tente de novo"],
])("status %p", (status, corpo, espera, texto) => expect(mensagemDeErro(status, corpo, espera)).toBe(texto));
```

- [ ] **Passo 3: Ver falhar.** `bun test tests/web`. Esperado: módulos não encontrados.
- [ ] **Passo 4: Implementar os dois arquivos.** `destinoSeguro` reutiliza `resolver`: só aceita caminho que comece com uma única `/`, sem `\`, e que resulte em uma tela para o perfil.
- [ ] **Passo 5: Amarrar os endereços aos da API.** Em `tests/web.test.ts`, troque a lista escrita à mão por `CAMINHOS`, para um endereço novo no front não ficar sem rota na API.
- [ ] **Passo 6: Ver passar.** `bun run test && bun run typecheck`.
- [ ] **Passo 7: Commit.** `feat: adiciona regras de rota e mensagens de erro do front`

---

### Tarefa 3: Folha, botão de caneta e estilo

**Files:**
- Create: `web/src/lib/contorno.ts`, `web/src/componentes/Folha.svelte`, `web/src/componentes/BotaoCaneta.svelte`, `web/src/estilo.css`
- Test: `tests/web/contorno.test.ts`

**Interfaces:**
- Produces:
  - `contornoDaFolha({ largura, altura, canto, semente }: { largura: number; altura: number; canto: number; semente: number }): string`, um caminho SVG fechado
  - `riscoDeCaneta({ largura, altura, semente }: { largura: number; altura: number; semente: number }): string`
  - `<Folha cor="branca" | "amarela">` com conteúdo filho
  - `<BotaoCaneta tipo="submit" | "button" ocupado={boolean} aoClicar={() => void}>` com conteúdo filho

- [ ] **Passo 1: Escrever os testes**

```ts
const folha = { largura: 520, altura: 700, canto: 16, semente: 11 };
test("a mesma semente dá o mesmo rasgo", () => {
  expect(contornoDaFolha(folha)).toBe(contornoDaFolha(folha));
  expect(contornoDaFolha({ ...folha, semente: 12 })).not.toBe(contornoDaFolha(folha));
});
test("o contorno é fechado e só tem números válidos", () => {
  for (const largura of [0, 1, 280, 520]) {
    const d = contornoDaFolha({ ...folha, largura });
    expect(d).toStartWith("M"); expect(d).toEndWith("Z"); expect(d).not.toMatch(/NaN|Infinity/);
  }
});
test("o picote tem um furo a cada 12 px, em média", () => {
  expect(contornoDaFolha(folha).match(/A3\.1 3\.1/g)).toHaveLength(43);
});
test("o risco da caneta muda a cada semente e nunca tem número inválido", () => { /* mesmas asserções para riscoDeCaneta */ });
```

- [ ] **Passo 2: Ver falhar.** `bun test tests/web/contorno.test.ts`.
- [ ] **Passo 3: Implementar `contorno.ts`.** Porte de `desenhar` e `riscoDeCaneta` do mockup, no nível "Bem vivas". Fica de fora a curva pela velocidade, que é da entrega 3.
- [ ] **Passo 4: Ver passar.**
- [ ] **Passo 5: Implementar os componentes e `estilo.css`** conforme o mockup.
  - `Folha`: canvas atrás do conteúdo, redesenhado por `ResizeObserver`, com `aria-hidden`.
  - `BotaoCaneta`: risca de novo no mouse e no foco pelo teclado; com `ocupado`, fica `disabled`.
- [ ] **Passo 6: Verificar.** `bun run typecheck && bun run test && bun run build` passam.
- [ ] **Passo 7: Commit.** `feat: adiciona a folha e o botão de caneta`

---

### Tarefa 4: Login, sessão e casca das telas

**Files:**
- Create: `web/src/lib/api.ts`, `web/src/lib/sessao.svelte.ts`, `web/src/lib/navegacao.svelte.ts`, `web/src/componentes/Cabecalho.svelte`, `web/src/telas/Entrar.svelte`, `web/src/telas/EmBreve.svelte`, `web/src/telas/SemConexao.svelte`, `playwright.config.ts`, `tests/e2e/servidor.ts`
- Modify: `web/src/App.svelte`, `web/src/main.ts`, `package.json`, `tests/helpers/api.ts` (exportar `senhaHash`)
- Test: `tests/e2e/entrar.e2e.ts`

**Interfaces:**
- Consumes: `type App`; tudo de `rotas.ts` e `erros.ts`; `Folha`, `BotaoCaneta`
- Produces:
  - `api = treaty<App>(location.origin)` em `api.ts`
  - `sessao.usuario: Usuario | null`, `sessao.estado: "carregando" | "pronta" | "sem-conexao"`, `sessao.carregar(): Promise<void>`, `sessao.entrar(email: string, senha: string): Promise<string | null>` (devolve o texto do erro), `sessao.sair(): Promise<string | null>`, `sessao.venceu(): void` (para qualquer 401 fora do login)
  - `navegacao.caminho: string`, `navegacao.ir(caminho: string, { trocar }?: { trocar?: boolean }): void`
  - script `test:telas`

- [ ] **Passo 1: Montar o ambiente dos testes de tela**

```bash
bun add -dE @playwright/test@1.66.1
bun --bun playwright install --with-deps chromium-headless-shell
```

  - Script: `"test:telas": "bun run build && bun --bun playwright test"`.
  - `playwright.config.ts`: `testDir: "tests/e2e"`, `testMatch: "*.e2e.ts"`, `baseURL: "http://localhost:3100"`, captura de tela em falha, sem novas tentativas (`retries: 0`, porque o limite de login é contado no banco), `webServer` com `bun tests/e2e/servidor.ts`, esperando `/health` e sem reaproveitar servidor.
  - `servidor.ts`: `abrirBancoDeTeste("e2e")`; usuários `ana` (solicitante), `caio` (atendente), `renata` (admin), `bruno` (solicitante, para o limite de tentativas) e `davi` (solicitante desativado), todos `@empresa.com` com `SENHA`; `createApp` com `web: "web/dist"` e `cookieSeguro: false`, na porta 3100.
  - `devcontainer.json`: o mesmo `playwright install` no fim do `updateContentCommand`.

- [ ] **Passo 2: Escrever os testes que falham**, um por comportamento, localizando elementos por papel e rótulo:

| Teste | Verifica |
|---|---|
| cada perfil cai na sua tela inicial | `ana` em `/canhotos`; `caio` e `renata` em `/fila`; título "Meus chamados" ou "Fila" |
| o menu mostra só o que o perfil acessa | "Contas" visível para `renata` e ausente para `caio` |
| sem sessão, volta ao destino depois do login | `/ficha/48` leva a `/entrar?volta=…`; após entrar, a URL é `/ficha/48` |
| senha errada | "E-mail ou senha inválidos" em `role="alert"`; o e-mail continua no campo; a senha fica vazia e com foco |
| limite de tentativas (`bruno`) | a 6ª tentativa mostra "Muitas tentativas. Tente de novo em 15 minutos" |
| conta desativada (`davi`) | "Esta conta está desativada. Procure um administrador" |
| dois cliques em Entrar | com `/auth/login` atrasado por `page.route`, só uma requisição sai |
| sessão vencida com a tela aberta | em `/ficha/48`, apagar os cookies e disparar `visibilitychange`, sem recarregar, leva a `/entrar?volta=…`; após entrar, volta |
| sair | leva a `/entrar`; o Voltar do navegador continua em `/entrar`; `GET /auth/eu` responde 401 |
| API fora do ar | `/auth/eu` abortado mostra "Sem conexão com o servidor…" e "Tentar de novo"; liberado, o botão abre a tela |
| só com o teclado | Tab passa por e-mail, senha e Entrar; Enter envia |
| celular de 390 px | `scrollWidth` do documento não passa da largura da janela |
| movimento reduzido | com `reducedMotion: "reduce"`, `document.getAnimations()` fica vazio ao focar o botão |

- [ ] **Passo 3: Ver falhar.** `bun run test:telas`. Esperado: falhas por elemento não encontrado, com o servidor no ar.

- [ ] **Passo 4: Implementar.**
  - `App.svelte`: chama `sessao.carregar()` ao abrir e quando a aba volta a ficar visível; só a primeira vez mostra o estado "carregando". Depois do login, vai para `destinoSeguro(volta, perfil)`. Aplica `resolver` a cada mudança de caminho e segue `ir` com `trocar: true`, para o Voltar não cair em redirecionamento.
  - `Entrar.svelte`: uma `Folha` branca com título "Entrar", campos "E-mail" (`type="email"`, `autocomplete="username"`) e "Senha" (`autocomplete="current-password"`), e o botão "Entrar". Abaixo: "Não tem conta? Peça a um administrador."
  - `Cabecalho.svelte`: nome do projeto, links de `linksDoMenu` com `aria-current="page"`, nome da pessoa e "Sair".
  - `EmBreve.svelte`: uma `Folha` com o título da tela e "Esta tela chega em uma próxima entrega." Vale para todas, menos `entrar`.
  - Títulos: Fila, Meus chamados, Abrir chamado, Chamado nº 48, Contas, Trocar senha. O `document.title` acompanha, no formato "Fila | TicketTracker", e o foco vai para o título a cada troca de tela.

- [ ] **Passo 5: Ver passar.** `bun run test:telas && bun run test && bun run typecheck`.
- [ ] **Passo 6: Conferir a aparência.** Capturas de `/entrar` e `/fila` em 1280 e 390 px, comparadas ao mockup: letra Archivo, topo rasgado, canto dobrado, nada cobrindo texto.
- [ ] **Passo 7: Commit.** `feat: adiciona login e navegação do front`

---

### Tarefa 5: CI e documentação

**Files:**
- Modify: `.github/workflows/ci.yml`, `README.md`, `CLAUDE.md`

- [ ] **Passo 1: CI.** Job `telas`, paralelo a `verificar`, com o mesmo serviço Postgres: `bun install --frozen-lockfile`, `bun --bun playwright install --with-deps chromium-headless-shell`, `bun run test:telas`. Em falha, guarda `test-results/` como artefato.
- [ ] **Passo 2: README.** Node 24 nos requisitos, com o motivo (checagem dos arquivos Svelte); `bun run dev` abre o front na 5173; `build`, `test:telas` e `dev:api` na tabela; produção com `bun run build` antes de `bun run start`.
- [ ] **Passo 3: CLAUDE.md.** Stack e comandos; `web/` e `src/web.ts` na arquitetura; regras novas: lógica em `.ts` sem DOM, testada com `bun test`, e fluxos em `tests/e2e/*.e2e.ts`; front importa de `src/` só tipos; endereço novo entra em `CAMINHOS` e em `src/web.ts`; `test:telas` passa antes do commit.
- [ ] **Passo 4: Verificação final.** Seguir o README em um clone limpo: instalar, compilar, `bun run start`, entrar e sair pelo navegador. Os três comandos de teste passam.
- [ ] **Passo 5: Commit.** `ci: testa as telas do front` e `docs: documenta o front`
