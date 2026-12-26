# Faixa da demonstração. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Em qualquer tela da demonstração, a pessoa troca de perfil, vê quanto tempo resta e recomeça, sobre dados que parecem reais.

**Architecture:** `Faixa.svelte` fica em `App.svelte`, acima do cabeçalho e fora do `{#key}`, para sobreviver à troca de perfil. Ela usa as rotas que já existem (`entrar`, `recomecar` e a situação). A pausa entra em `Consulta`, com a regra em um arquivo sem DOM. Tudo no front é ligado por `import.meta.env.VITE_DEMONSTRACAO === "true"`, escrito em cada condição, para a compilação normal descartar o código.

**Tech Stack:** a atual; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-demonstracao-capa-design.md` (entrega 2) e `docs/superpowers/specs/2026-12-25-demonstracao-design.md` (faixa, dados do modelo e cota do Neon)

## Global Constraints
- Um PR, na branch `feat/demonstracao-faixa`, que parte de `fix/capa-pendencias` (PR #29).
- TDD do `CLAUDE.md`: o teste falha antes, pelo motivo esperado.
- `bun run typecheck`, `bun run test` e `bun run test:telas` antes de cada commit. As telas rodam depois do resto, não junto.
- O front importa de `src/` só tipos. Cores só pelas variáveis de `estilo.css`. Foco visível em todo botão.
- Trocar de perfil mantém o banco. "Recomeçar" apaga a visita, cria outra e conta no limite de 5 por hora.
- No celular, a faixa quebra em duas linhas, sem cobrir a folha.

## Review Focus
1. **A visita acabou no servidor, mas a aba ainda mostra a antiga, e a pessoa clica em "Ver como":** o servidor cria outra visita, e nenhum rascunho da antiga aparece nela (Tarefa 3).
2. **"Recomeçar" sem resposta, com a visita já trocada:** a faixa percebe a visita nova e limpa a tela (Tarefa 3).
3. **Renata desativou Caio, e alguém clica em Caio:** a faixa mostra o motivo, e a pessoa continua como estava (Tarefa 2).
4. **Ana escolhida na ficha de um chamado de outra pessoa:** vai para "Meus chamados", e não para "Este chamado não existe" (Tarefa 2).
5. **Volta depois de 5 minutos parada:** a primeira ação já atualiza os dados, sem esperar 15 segundos (Tarefa 4).

---

### Tarefa 1: chamados fictícios

**Files:** alterar `src/demonstracao/dados.ts`; testes em `tests/demonstracao/modelo.test.ts` e `tests/demonstracao/app.test.ts`.

**Produz:** 14 chamados, dos quais 4 de Ana, e as contas `bruno@exemplo.com` e `livia@exemplo.com`. `PERSONAS` não muda: não se entra nelas com um clique.

- [x] **Passo 1:** testes que falham, em `modelo.test.ts`. O teste atual "monta o modelo com as três contas..." vira "monta o modelo com cinco contas e 14 chamados nas quatro situações":
  - perfis: 3 solicitantes, 1 atendente e 1 admin; 14 chamados; as quatro situações presentes
  - Ana tem um chamado em andamento e um resolvido; "Monitor piscando" continua sendo dela e aberto, pois os testes de tela o usam
  - "as datas fazem sentido": quanto maior o número do chamado, mais recente ele é; todos têm no máximo 7 dias; nenhum comentário é anterior ao chamado nem posterior a `agora`
  - "há anotação interna em pelo menos 4 chamados, sempre da equipe"
- [x] **Passo 2:** escreva os dados desta tabela, do mais antigo para o mais novo. Descrições e conversas ficam a cargo de quem implementa, sem dados que pareçam reais.

| Título | Quem | Situação | Horas atrás |
|---|---|---|---|
| Teclado com teclas soltas | Ana | fechado | 120 |
| Notebook não reconhece o projetor | Bruno | fechado | 101 |
| Instalar o leitor de PDF | Lívia | resolvido | 97 |
| Internet cai na sala de reunião | Bruno | em andamento | 76 |
| Senha do e-mail expirou | Lívia | fechado | 72 |
| Cadeira do ponto 12 sem rodinha | Bruno | resolvido | 53 |
| Telefone do balcão mudo | Lívia | em andamento | 49 |
| Impressora puxa duas folhas | Ana | em andamento | 26 |
| Planilha de férias não abre | Bruno | resolvido | 25 |
| Sem acesso à pasta do financeiro | Ana | resolvido | 22 |
| Etiquetas saem desalinhadas | Lívia | em andamento | 6 |
| Computador reinicia sozinho | Bruno | aberto | 4 |
| Monitor piscando | Ana | aberto | 2 |
| Sistema de ponto fora do ar | Lívia | aberto | 1 |

- [x] **Passo 3:** ajuste a contagem de `app.test.ts` (4 passa a 14, na lista vista pela equipe). Suítes e commit `feat: demonstração com 14 chamados plausíveis`.

### Tarefa 2: faixa com "Ver como" e o tempo que resta

**Files:** criar `web/src/lib/faixa.ts` e `web/src/componentes/Faixa.svelte`; alterar `web/src/App.svelte`; testes em `tests/web/faixa.test.ts`, `tests/web/compilacao.test.ts` e `tests/e2e/demonstracao/faixa.e2e.ts`.

**Consome:** `PERFIS` e `quantoFalta` (`capa.ts`), `apiDaDemonstracao`, `sessao.assumir`, `telaInicial`.
**Produz:**
- `fichaAberta(caminho: string): number | null`
- `destinoDaTroca(caminho: string, perfil: Perfil, podeVer: boolean): string`, que devolve o próprio caminho se for uma ficha que o perfil pode ver e, nos outros casos, `telaInicial(perfil)`
- `Faixa.svelte`, com `{ usuario: Usuario }`: região com o nome acessível "Demonstração"

- [x] **Passo 1:** testes que falham, em `faixa.test.ts`, para as duas funções: `/ficha/3` com `podeVer` verdadeiro e falso; `/contas` e `/senha`; os três perfis.
- [x] **Passo 2:** testes que falham, em `faixa.e2e.ts`:
  - "troca de perfil sem perder nada": Ana abre um chamado, "Ver como" Caio cai em `/fila`, e o chamado está lá
  - "na ficha, continua na mesma ficha": Caio na ficha de "Monitor piscando", e depois Ana
  - "na ficha de outra pessoa, Ana vai para os chamados dela": a partir de "Sistema de ponto fora do ar", termina em `/canhotos`
  - "o perfil atual está marcado e não faz pedido": `aria-pressed="true"` e nenhum `POST` ao clicar nele
  - "diz quanto falta": "Some em 2[34] h"
  - "se o perfil foi desativado, diz o motivo": Renata desativa Caio em `/contas`; clicar em Caio mostra o `alert` "A conta de Caio foi desativada...", e ela continua como Renata
  - "cabe em um celular": 390 de largura, `larguraQueSobra` até 0, e a faixa não cobre o cabeçalho
  - "dá para trocar só com o teclado, e o foco fica visível"
  - em `compilacao.test.ts`, "sem a demonstração, não há faixa": o código não contém "Ver como"
- [x] **Passo 3:** a troca faz `POST /demonstracao/entrar`; para Ana em uma ficha, confere antes de mudar a tela se `GET /chamados/:id` responde; depois `sessao.assumir` e `navegacao.ir`. Durante a troca, os botões ficam ocupados, e um segundo clique não faz outro pedido.
- [x] **Passo 4:** a faixa consulta a situação ao aparecer e ao voltar para a aba. O texto do tempo se refaz a cada minuto, sem pedido à API; vencido o prazo, chama `sessao.carregar()`, que leva à capa.
- [x] **Passo 5:** confira por captura de tela, em 1280 e 390 de largura. Suítes e commit `feat: troca de perfil em qualquer tela da demonstração`.

### Tarefa 3: "Recomeçar" e visita trocada em outra aba

**Files:** alterar `web/src/componentes/Faixa.svelte`, `web/src/lib/sessao.svelte.ts` e `web/src/App.svelte`; testes em `tests/e2e/demonstracao/faixa.e2e.ts`.

**Produz:**
- `sessao.epoca: number`, reativo, que aumenta em `esquecerTudo`; o `{#key}` de `App.svelte` passa a usar a época e o `usuario.id`, para a tela ser refeita mesmo com o mesmo número de conta
- `sessao.trocarVisita(usuario: Usuario): void`: `esquecerTudo` e `assumir`, sem espera entre os dois

- [x] **Passo 1:** testes que falham:
  - "recomeçar pede confirmação no próprio botão": o primeiro clique troca o texto para "Apagar tudo e recomeçar?" e não faz pedido; Escape ou tirar o foco volta a "Recomeçar"
  - "recomeçar apaga tudo e mantém o perfil": o chamado aberto antes some, um rascunho também, e a pessoa cai na tela inicial do perfil
  - "se passou do limite, diz quanto esperar" (`page.route` com 429 e `retry-after`): a visita e o rascunho continuam
  - "recomeçar sem resposta, mas já trocada": `page.route` faz o pedido real (`rota.fetch()`) e devolve 500; o rascunho some
  - "duas abas": as duas na mesma ficha como Ana, a segunda com um rascunho; a primeira recomeça; ao voltar para a segunda, o campo está vazio
  - "a visita acabou no servidor, e Ver como cria outra": os cookies somem sem aviso à aba; clicar em Caio e depois em Ana não traz o rascunho antigo
- [x] **Passo 2:** a faixa guarda o `expiraEm` da última consulta. Consulta de novo ao voltar para a aba, depois de cada troca de perfil (antes de `assumir`) e depois de uma falha ao recomeçar. Se havia um valor e o novo é outro, `trocarVisita`. Respostas atrasadas são ignoradas, como em `consultar`, da `Capa`.
- [x] **Passo 3:** marque o item 9 em `2026-12-25-demonstracao-capa-pendencias.md`. Suítes e commit `feat: recomeça a demonstração em qualquer tela`.

### Tarefa 4: pausa da consulta sem ação da pessoa

**Files:** criar `web/src/lib/presenca.ts`; alterar `web/src/lib/consulta.svelte.ts`; testes em `tests/web/presenca.test.ts`, `tests/web/compilacao.test.ts` e `tests/e2e/demonstracao/pausa.e2e.ts`.

**Produz:** `class Presenca`, com `constructor(agora?: () => number)`, `ausente(): boolean` (5 minutos ou mais desde a última ação), `agir(): void` e `aoVoltar(avisar: () => void): () => void`, que avisa só na ação que encerra uma ausência e devolve a função que para. A instância `presenca` e a ligação com os eventos `pointerdown`, `pointermove`, `keydown`, `wheel` e `visibilitychange` ficam no mesmo arquivo.

- [x] **Passo 1:** testes que falham, em `presenca.test.ts`, com relógio de mentira: 4 min 59 s não é ausência; 5 min é; `agir` encerra e avisa uma vez; sem ausência, não avisa; depois de parar, não avisa.
- [x] **Passo 2:** testes que falham, em `pausa.e2e.ts`, com `page.clock`: na fila, depois de 5 minutos sem ação, mais 60 s não fazem nenhum `GET /chamados`; mover o mouse faz um na hora, e a consulta a cada 15 s volta.
- [x] **Passo 3:** em `Consulta.iniciar`, a consulta periódica não roda com `presenca.ausente()`, e `aoVoltar` chama `atualizarSeVisivel`. Em `compilacao.test.ts`, "sem a demonstração, a consulta não pausa": o código não contém `wheel`, que no front só `presenca.ts` usa (confira também nas dependências compiladas).
- [x] **Passo 4:** suítes e commit `feat: a demonstração para de consultar quando ninguém está usando`.

### Tarefa 5: conferência da publicação e documentos

**Files:** alterar `scripts/conferir-publicacao.ts`, `tests/scripts/conferir-publicacao.test.ts`, `README.md`, `CLAUDE.md` e `docs/publicacao.md`.

- [x] **Passo 1:** teste que falha: "reprova se não dá para recomeçar", com `/demonstracao/recomecar` respondendo 500. A aplicação do teste passa a usar `limites: { ...LIMITES, novasPorHora: 1_000 }`, porque cada conferência cria duas visitas.
- [x] **Passo 2:** `conferir` recomeça no fim como atendente e exige que a lista não tenha mais o chamado "Conferência da publicação".
- [x] **Passo 3:** o `beforeAll` desse arquivo recebe limite de 30 s: o preparo dos bancos passou dos 5 s padrão em duas execuções locais em 2026-12-26.
- [x] **Passo 4:** documentos: a faixa e a pausa no `CLAUDE.md`, o passo novo em `publicacao.md`. Suítes e commit `feat: confere o recomeço antes de liberar a publicação`.

## Verificação final
- [ ] As três suítes passam. `bun run build:demonstracao` e `bun run demonstracao`: percorra capa, troca, recomeço e duas abas no navegador, e pare o servidor.
- [ ] Revisão da branch por um revisor novo, com o Review Focus acima; depois, o PR.

## Fica para depois
Publicar pela primeira vez, que depende da configuração de `docs/publicacao.md`; depois, o README com o link e as capturas, e a remoção do protótipo, com a confirmação do usuário.
