# Capa da demonstração. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Quem abre a demonstração vê a capa e entra com um clique; a instalação normal continua com o login de sempre.

**Architecture:** O mesmo front é compilado duas vezes. Com `VITE_DEMONSTRACAO=true`, `App.svelte` mostra `Capa` no lugar de `Entrar`. As regras da capa ficam em um arquivo sem DOM; as chamadas usam os tipos das rotas da demonstração.

**Tech Stack:** a atual; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-demonstracao-capa-design.md`

## Global Constraints
- Um PR, na branch `feat/demonstracao-capa`: só a entrega 1 do design.
- TDD do `CLAUDE.md`: o teste falha antes, pelo motivo esperado.
- `bun run test`, `bun run typecheck` e `bun run test:telas` antes de cada commit.
- O front importa de `src/` só tipos. Cores só pelas variáveis de `estilo.css`.
- Pasta da compilação: `web/dist-demonstracao`. Variável: `VITE_DEMONSTRACAO`.
- Código no GitHub: `https://github.com/igorpardinho/TicketTracker`.

## Review Focus
1. **Demonstração cheia ao clicar:** a API responde 503, que `mensagemDeErro` traduz como falha do servidor. A capa diz que está cheia (Tarefa 3).
2. **Clique em outro perfil durante a espera:** um pedido só (Tarefa 3).
3. **Rascunho da visita anterior, depois de ela vencer com a tela aberta:** não aparece na nova (Tarefa 3).
4. **Capa aberta há horas, com a visita vencendo nesse meio-tempo:** conta como visita nova (Tarefas 2 e 3).
5. **Publicar por engano a compilação normal:** a conferência falha (Tarefa 4).

---

### Tarefa 1: duas compilações e o servidor de testes

**Files:** alterar `package.json`, `.gitignore`, `playwright.config.ts`, `web/src/App.svelte`; criar `web/src/telas/Capa.svelte`, `tests/e2e/servidor-demonstracao.ts`, `tests/e2e/demonstracao/capa.e2e.ts`; teste também em `tests/e2e/entrar.e2e.ts`.

**Produz:** script `build:demonstracao`; projeto `demonstracao` do Playwright, na porta 3102.

- [ ] **Passo 1:** `build:demonstracao` é `VITE_DEMONSTRACAO=true bun --bun vite build --config web/vite.config.ts --outDir dist-demonstracao`. `test:telas` compila as duas antes do Playwright. `.gitignore` recebe `web/dist-demonstracao/`.
- [ ] **Passo 2:** `servidor-demonstracao.ts <porta>` usa `abrirDemonstracaoDeTeste("e2e")`, monta o modelo e sobe `createDemonstracao` com `cookieSeguro: false`, `web: "web/dist-demonstracao"` e `limites: { ...LIMITES, novasPorHora: 1_000 }`, pois todos os testes vêm do mesmo endereço. O projeto `leitura` ignora também `**/demonstracao/**`.
- [ ] **Passo 3:** testes que falham:
  - `capa.e2e.ts`, "a capa apresenta os três perfis": em `/entrar`, título "TicketTracker" e botões "Ana, solicitante", "Caio, atendente" e "Renata, admin"
  - `entrar.e2e.ts`, "a instalação normal não tem a capa": nenhum botão "Ana, solicitante", e nenhum arquivo `.js` de `web/dist/assets` contém `/demonstracao` nem "Entre e mexa à vontade". Este passa desde já: prove-o trocando a condição de `App.svelte` por `true` e veja-o falhar no Passo 4.
- [ ] **Passo 4:** `Capa.svelte` só com título, frase e botões; em `App.svelte`, `{#if import.meta.env.VITE_DEMONSTRACAO}<Capa />{:else}<Entrar />{/if}`.
- [ ] **Passo 5:** suítes e commit `feat: compila o front da demonstração à parte`.

### Tarefa 2: regras da capa

**Files:** criar `web/src/lib/capa.ts`; teste em `tests/web/capa.test.ts`.

**Produz:**
- `type SituacaoDaVisita = Static<typeof situacaoModel>` (tipo de `src/demonstracao/model.ts`)
- `PERFIS: { perfil: Perfil; nome: string; faz: string }[]`
- `visitaValendo(situacao: SituacaoDaVisita | null, agora: Date): boolean`
- `quantoFalta(expiraEm: string, agora: Date): string`
- `avisoDaCapa(situacao: SituacaoDaVisita, agora: Date, fuso?: string): string | null`

- [ ] **Passo 1:** testes que falham:
  - `quantoFalta`: 23 h 40 min dá "23 h"; 59 min dá "59 min"; 20 s dá "1 min"
  - `visitaValendo`: falso sem situação, sem `expiraEm` e com `expiraEm` já passado
  - `avisoDaCapa`: visita valendo, "Sua demonstração continua. Some em 23 h"; `terminou`, ou `expiraEm` já passado, "Sua demonstração terminou. Escolha um perfil para começar outra"; sem vaga, "A demonstração está cheia. A próxima vaga abre por volta das 14:30"; sem vaga e sem previsão, "A demonstração está cheia. Tente de novo mais tarde"; com vaga e sem visita, `null`
  - com visita valendo, a falta de vaga não aparece; sem vaga e com a visita terminada, vale o aviso de cheia
- [ ] **Passo 2:** implemente, usando `hora` de `formato.ts`. Suítes e commit `feat: decide o que a capa diz`.

### Tarefa 3: entrar com um clique

**Files:** criar `web/src/lib/api-demonstracao.ts`, `web/src/componentes/FormularioDeEntrada.svelte`; alterar `web/src/lib/sessao.svelte.ts`, `web/src/lib/api.ts`, `web/src/telas/Capa.svelte`, `web/src/telas/Entrar.svelte`; testes em `tests/e2e/demonstracao/capa.e2e.ts`.

**Consome:** `PERFIS`, `visitaValendo`, `avisoDaCapa`.
**Produz:**
- `apiDaDemonstracao = treaty<ReturnType<typeof createDemonstracao>["app"]>(...)`, com as opções de `api.ts`, que passam a ser exportadas
- `sessao.assumir(usuario: Usuario): void`, que torna pública a definição que `entrar` já usa
- `sessao.esquecerTudo(): void`, que apaga `memoria`, `respostas` e `aberturas`; `sair` passa a usá-la

- [ ] **Passo 1:** testes que falham, contra a demonstração real. Só os marcados com `page.route` simulam a resposta:
  - "entra como cada perfil com um clique": Ana em `/canhotos`, Caio e Renata em `/fila`
  - "abre como Ana e atende como Caio": o chamado aberto por uma aparece para o outro, depois de sair
  - "durante a espera, trava os três botões e explica" (`page.route` atrasa 3,5 s): "Preparando o seu espaço...", depois "O primeiro acesso demora um pouco mais"; clicar em outro perfil não faz outro pedido
  - "se a entrada falha, diz o motivo e libera os botões" (`page.route` com 429 e `retry-after`)
  - "cheia ao clicar, diz que está cheia" (`page.route`: entrar com 503, situação com `vaga: false`)
  - "sem a situação, avisa que pode estar fora do ar e ainda deixa entrar" (`page.route` aborta só `GET /demonstracao`)
  - "visita terminada com a tela aberta": Ana digita uma resposta, os cookies somem, a tela volta à capa; ela entra de novo, e a resposta está em branco
  - "entra com e-mail e senha na própria capa": abre o formulário e entra como `ana@exemplo.com`, com a senha `demonstracao`; sem visita, mostra "Comece por um dos perfis da demonstração"
  - "pelo teclado, com o foco visível no perfil" e "cabe em um celular"
- [ ] **Passo 2:** extraia `FormularioDeEntrada` de `Entrar.svelte`. Os testes de `entrar.e2e.ts` continuam passando sem mudança.
- [ ] **Passo 3:** a capa consulta a situação ao abrir, sem esperar por ela. Ao entrar: se `visitaValendo` for falso, `esquecerTudo`; depois `assumir`. Se falhar, consulta de novo; sem vaga nem visita, o aviso de cheia toma o lugar do erro.
- [ ] **Passo 4:** confira por captura de tela, em 1280 e 390 de largura. Suítes e commit `feat: entra na demonstração com um clique`.

### Tarefa 4: publicar a capa

**Files:** alterar `scripts/empacotar.ts`, `scripts/demonstracao.ts`, `scripts/conferir-publicacao.ts`, `.github/workflows/ci.yml`, `.github/workflows/publicar.yml`, `README.md`, `CLAUDE.md`; teste em `tests/scripts/conferir-publicacao.test.ts`.

- [ ] **Passo 1:** teste que falha: "recusa uma publicação com a tela de login comum". O script de mentira da página passa a conter "Entre e mexa à vontade"; sem isso, `conferir` rejeita com "A página publicada não é a da demonstração".
- [ ] **Passo 2:** `conferir` lê o script que a página carrega e exige o texto.
- [ ] **Passo 3:** `empacotar.ts` e `demonstracao.ts` usam `web/dist-demonstracao`; os dois workflows rodam `bun run build:demonstracao`. README e `CLAUDE.md`: o comando, a pasta e a regra de que código da demonstração no front só entra por `VITE_DEMONSTRACAO`.
- [ ] **Passo 4:** `bun run build:demonstracao` e `bun run demonstracao`; percorra a capa no navegador e pare o servidor.
- [ ] **Passo 5:** suítes e commit `feat: publica a demonstração com a capa`.

## Verificação final
- [ ] As três suítes passam, e nenhum banco de teste da demonstração sobra no servidor além dos que a próxima execução recria.
- [ ] Revisão da branch por um revisor novo, com o Review Focus acima; depois, o PR.

## Fica para depois
Faixa, pausa da consulta automática e dados definitivos: entrega 2, com plano próprio. Até lá, produção não deve ser aprovada.
