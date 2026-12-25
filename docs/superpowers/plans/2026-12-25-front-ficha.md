# Front, entrega 3: ficha completa. Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Atender um chamado inteiro pela ficha: responder, anotar, carimbar a situação e puxar a via interna, com a ficha crescendo a partir da fila.

**Architecture:** Regras (ações por situação, rascunhos, molas, contornos) ficam em `.ts` sem DOM. `Consulta` ganha `mudar`, que aplica o que a API confirmou e descarta consultas mais antigas. Cada gesto fica em um componente: `Resposta`, `BotaoBorracha` e `Vias`. A passagem entre fila e ficha usa a View Transitions API do navegador; sem ela, a tela troca na hora.

**Tech Stack:** a das entregas anteriores; nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-25-front-design.md`, seções "Regras do conceito", "Ficha", "Fila" (transição), "Dados e erros", "Movimento" e "Acessibilidade". Movimento de referência: `2026-12-25-front-mockup.html`.

## Global Constraints
- A API não muda. Comentário: até 5.000 caracteres, com ao menos um visível. Chamado fechado não recebe comentários.
- O que se escreve na branca aparece na amarela, nunca o contrário. O solicitante não vê a amarela nem menção a ela.
- Todo movimento nasce de uma ação da pessoa, pode ser interrompido e some com `prefers-reduced-motion`.
- Todo gesto tem um botão equivalente, com foco visível. Folha guardada fica fora do teclado e do leitor de tela.
- O carimbo só bate quando a API confirma. O que a pessoa digita ou arrasta nunca é interrompido pela atualização.
- Animar com `transform` e `opacity`; o contorno só é redesenhado enquanto a folha se move.
- Cores só pelas variáveis de `estilo.css`. Contraste mínimo de 4,5:1, inclusive nas cópias da amarela.
- `bun run test`, `bun run typecheck` e `bun run test:telas` passam antes de cada commit. Branch: `feat/front-ficha`.

## Review Focus
1. **Sessão que vence enquanto a pessoa escreve:** depois do login, o texto continua lá. Outra pessoa que entre não o vê (Tarefa 1).
2. **Alguém fecha o chamado enquanto outra pessoa escreve:** o texto continua legível para copiar, com o motivo (Tarefa 1).
3. **Resposta gravada cuja confirmação se perdeu:** a conversa é recarregada antes de a pessoa tentar de novo, para ela não enviar duas vezes (Tarefa 1).
4. **Clique duplo em "Fechar chamado":** pede confirmação, não fecha (Tarefa 2).
5. **Tela de 120 Hz, celular girado e janela redimensionada:** o puxão dura o mesmo tempo, e as folhas se reacomodam (Tarefa 3).

## Decisões
- **Testes que gravam usam outro servidor e outro banco** (porta 3101, `e2e_escrita`), em `tests/e2e/escrita/`. Os da fila contam chamados e não podem ver os criados por outros testes.
- **Rascunhos ficam em memória, por pessoa, chamado e via.** Sobrevivem a ir à fila e à sessão vencida; somem ao sair e ao recarregar a página.
- **O carimbo que voa é uma cópia visual.** O botão real fica no lugar e guarda o foco.
- **A via interna começa guardada** e lembra a última posição enquanto a pessoa navega na aba. A aba diz quantas anotações há, para a equipe não deixar de vê-las.
- **"Reabrir" não pede confirmação**, porque tem volta.

## Arquivos
| Arquivo | Responsabilidade |
|---|---|
| `web/src/lib/ficha.ts` | Ações por situação (sem DOM) |
| `web/src/lib/rascunhos.ts` | Textos ainda não enviados (sem DOM) |
| `web/src/lib/mola.ts` | Molas e término do arraste (sem DOM) |
| `web/src/lib/contorno.ts` | Ganha curva, onda, recorte e a borda da borracha |
| `web/src/lib/movimento.ts` | Diz se a pessoa aceita movimento |
| `web/src/lib/transicao.ts` | Passagem entre fila e ficha |
| `web/src/lib/consulta.svelte.ts` | Ganha `mudar` |
| `web/src/componentes/Resposta.svelte` | Campo, envio, erro e rascunho de uma via |
| `web/src/componentes/BotaoBorracha.svelte`, `Situacao.svelte` | Botão de carimbo; ações, confirmação e voo |
| `web/src/componentes/Vias.svelte` | Posição das folhas, puxão e aba |
| `tests/e2e/servidor.ts`, `playwright.config.ts` | Dois servidores: leitura (3100) e escrita (3101) |

---

### Task 1: Responder e anotar

**Files:**
- Create: `web/src/lib/rascunhos.ts`, `web/src/componentes/Resposta.svelte`
- Modify: `web/src/lib/consulta.svelte.ts`, `web/src/lib/sessao.svelte.ts`, `web/src/telas/Ficha.svelte`, `playwright.config.ts`, `tests/e2e/servidor.ts`, `tests/e2e/ajuda.ts`
- Test: `tests/web/rascunhos.test.ts`, `tests/e2e/escrita/resposta.e2e.ts`

**Interfaces — Produces:**
- `rascunhos.ler(usuarioId: number, chamadoId: number, via: Via): string`, `rascunhos.guardar(usuarioId: number, chamadoId: number, via: Via, texto: string): void`, `rascunhos.apagarTudo(): void`; `type Via = "branca" | "amarela"`
- `consulta.mudar(aplicar: (dados: T) => T): void`: aplica, guarda em `memoria`, ignora o resultado de uma consulta já em curso e faz outra
- `<Resposta chamadoId usuarioId via rotulo textoDoBotao fechado aoEnviar>`, com `aoEnviar: (texto: string) => Promise<Falha | null>`
- `abrirChamado(page: Page, titulo: string, situacao?: Situacao): Promise<number>` em `ajuda.ts`: abre como `ana` e muda a situação como `caio`, em contextos de requisição próprios, sem trocar a sessão da página

- [ ] **Passo 1: Separar os testes que gravam.** `servidor.ts` recebe porta e nome do banco por argumento. `playwright.config.ts` passa a ter dois `webServer` e os projetos `leitura` e `escrita`. `bun run test:telas`: os 64 testes atuais continuam passando.
- [ ] **Passo 2: Escrever os testes que falham.** Unidade de `rascunhos`: guarda por pessoa, chamado e via; texto vazio apaga; `apagarTudo` apaga. Tela:

| Teste | Verifica |
|---|---|
| a equipe responde na branca (`caio`) | "Resposta para Ana", "Responder": o texto aparece nas duas vias, o campo esvazia e mantém o foco; "Resposta enviada" em `aria-live` |
| a equipe anota na amarela | "Anotação para a equipe", "Anotar": aparece só na amarela; `ana` não a recebe |
| o solicitante responde (`ana`) | rótulo "Sua resposta"; a página continua sem "interna" e "equipe" |
| texto vazio ou só com espaços | não faz requisição; "Escreva antes de enviar" ligado ao campo por `aria-describedby`, com foco nele |
| 5.000 caracteres | envia; o campo não aceita o 5.001º |
| clique duplo em "Responder" | uma requisição |
| erro 500 e sem rede | mensagem em `role="alert"`; o texto fica no campo |
| gravou, mas a confirmação se perdeu | a rota grava e aborta: a conversa mostra a resposta e o alerta diz "Confira se ela já aparece na conversa antes de enviar de novo" |
| consulta antiga não apaga a resposta nova | um `GET` anterior ao envio responde depois dele: a resposta continua visível o tempo todo |
| atualização automática durante a digitação | após 15 s, texto, cursor e foco iguais |
| rascunho ao ir à fila e voltar | o texto continua nas duas vias |
| sessão vencida ao enviar | login e volta: texto no campo; se quem entra é `renata`, campo vazio |
| chamado fechado | sem campos nem botões; "Este chamado foi fechado e não recebe comentários." |
| fechado por outra pessoa durante a digitação | após 15 s, o campo vira somente leitura com o texto, e a frase acima aparece |
| envio com 409 | mostra o motivo da API e recarrega o chamado |

- [ ] **Passo 3: Ver falhar.** `bun test tests/web` e `bun run test:telas`.
- [ ] **Passo 4: Implementar.** Linhas de escrita e risco de foco do mockup; texto novo aparece como escrito, da esquerda para a direita, em 0,5 s, só para quem enviou. `sessao.sair` apaga os rascunhos; `venceu` não.
- [ ] **Passo 5: Ver passar.** Os três comandos de teste.
- [ ] **Passo 6: Commit.** `feat: permite responder e anotar na ficha`

---

### Task 2: Carimbar a situação

**Files:**
- Create: `web/src/lib/ficha.ts`, `web/src/lib/movimento.ts`, `web/src/componentes/BotaoBorracha.svelte`, `web/src/componentes/Situacao.svelte`
- Modify: `web/src/lib/contorno.ts`, `web/src/telas/Ficha.svelte`
- Test: `tests/web/ficha.test.ts`, `tests/web/contorno.test.ts`, `tests/e2e/escrita/situacao.e2e.ts`

**Interfaces:**
- Consumes: `consulta.mudar`, `abrirChamado`
- Produces: `acoesDaEquipe(situacao: Situacao): { para: Situacao; texto: string; confirmar?: string }[]`; `contornoDaBorracha({ largura, altura, semente }): string`; `comMovimento(): boolean`, que consulta `prefers-reduced-motion` a cada uso

- [ ] **Passo 1: Escrever os testes que falham**

```ts
expect(acoesDaEquipe("aberto")).toEqual([{ para: "em_andamento", texto: "Começar atendimento" }]);
expect(acoesDaEquipe("em_andamento")).toEqual([{ para: "resolvido", texto: "Marcar como resolvido" }]);
expect(acoesDaEquipe("resolvido")).toEqual([
  { para: "fechado", texto: "Fechar chamado", confirmar: "Confirmar: é definitivo" },
  { para: "aberto", texto: "Reabrir" },
]);
expect(acoesDaEquipe("fechado")).toEqual([]);
```

| Teste de tela | Verifica |
|---|---|
| atender até fechar (`caio`) | cada botão leva ao carimbo seguinte, inclusive Reabrir; no fim, nenhum botão e a frase de chamado fechado |
| só bate quando a API confirma | com a resposta retida, o carimbo atual não muda e o botão fica `aria-disabled`; ao liberar, muda |
| recusa (409, por mudança de outra pessoa) | não carimba; mostra o motivo da API e a situação recarregada |
| sem rede | situação igual, alerta, e o botão volta a funcionar |
| fechar pede confirmação | o primeiro clique só troca o texto; Esc, clique fora ou sair do botão desfazem |
| clique duplo e Enter segurado em "Fechar chamado" | o chamado continua resolvido |
| teclado | o foco segue no botão da ação seguinte; ao fechar, vai para a frase de chamado fechado |
| anúncio | "Situação: Resolvido" visível junto aos botões, em `aria-live`, porque o campo pode estar fora da vista |
| movimento reduzido | nenhuma animação (`document.getAnimations()` vazio); o carimbo muda na hora |
| fila depois de carimbar | ao voltar, a contagem e a divisória já refletem a mudança, sem esperar a API, e o foco não se perde |
| solicitante | nenhum botão de situação |

- [ ] **Passo 2: Ver falhar.** `bun test tests/web` e `bun run test:telas`.
- [ ] **Passo 3: Implementar.** Voo de 330 ms até o campo, espera parada sobre ele se a API demorar, batida de 160 ms e volta de 380 ms, com as curvas do mockup. A volta não bloqueia outra ação. Se o campo estiver fora da janela, não há voo. `Ficha` atualiza também a lista "chamados" em `memoria`.
- [ ] **Passo 4: Ver passar**, e conferir capturas em 1280 e 390 px nas quatro situações.
- [ ] **Passo 5: Commit.** `feat: permite carimbar a situação do chamado`

---

### Task 3: Puxar a via interna

**Files:**
- Create: `web/src/lib/mola.ts`, `web/src/componentes/Vias.svelte`
- Modify: `web/src/lib/contorno.ts`, `web/src/componentes/Folha.svelte`, `web/src/telas/Ficha.svelte`, `tests/e2e/ficha.e2e.ts`
- Test: `tests/web/mola.test.ts`, `tests/web/contorno.test.ts`, `tests/e2e/vias.e2e.ts`

**Interfaces — Produces:**
- `class Mola { constructor(opcoes: { rigidez: number; atrito: number; x?: number }); x: number; v: number; alvo: number; avancar(ms: number): boolean }`, que devolve se ainda se move; passo fixo de 1/60 s, com sobra acumulada
- `terminoDoArraste(posicao: number, velocidade: number): 0 | 1`
- `contornoDaFolha` aceita `curva?: number`, `onda?: number` e `recorte?: number` (altura do recorte para o dedo); sem eles, o desenho é idêntico ao atual
- `<Vias anotacoes={number} branca={Snippet} amarela={Snippet}>`, com o método `pular()`

- [ ] **Passo 1: Escrever os testes que falham.** Unidade:

```ts
// Mesmo tempo real, com quadros de 60 e de 144 Hz: mesma posição.
expect(Math.abs(depoisDe(300, 1000 / 60) - depoisDe(300, 1000 / 144))).toBeLessThan(0.05);
// Aba parada por 10 s não faz a folha saltar: um quadro conta no máximo 100 ms.
// A mola para: `avancar` devolve false e x === alvo.
test.each([[0.6, 0, 1], [0.4, 0, 0], [0.3, 0.05, 1], [0.7, -0.05, 0], [1, 0, 1], [0, 0, 0]])(/* terminoDoArraste */);
// contornoDaFolha: sem curva, onda e recorte, igual ao de hoje; com qualquer valor, nenhum NaN no caminho.
```

| Teste de tela | Verifica |
|---|---|
| começa guardada | "Puxar a via interna, 2 anotações" com `aria-expanded="false"`; o conteúdo da amarela é `inert` e fora da ordem do Tab |
| puxar e guardar pelo botão, com mouse e teclado | "Guardar a via interna"; em 1280 px, as duas inteiras na janela, lado a lado, sem se cobrir |
| arrastar | passar da metade puxa; soltar antes devolve; um puxão curto e rápido também puxa; o clique que encerra o arraste não alterna de novo |
| 390 px | puxada, a branca vira uma borda de 34 px e fica `inert`; sem rolagem lateral; arrastar na vertical rola a página |
| girar o celular e redimensionar com ela puxada | de 390 para 1280 px e de volta, as folhas se reacomodam sem se cobrir |
| lembrar a posição | puxada na ficha 1, continua puxada na 4 e após voltar da fila |
| responder com ela guardada | a amarela se move e volta sozinha a guardada |
| atualização durante o arraste | uma resposta nova chega com o ponteiro pressionado: a folha fica sob o dedo |
| movimento reduzido | muda na hora, sem curva |
| solicitante | nenhuma aba; a branca centralizada, com a mesma largura de antes |

Em `ficha.e2e.ts`, os testes que leem a amarela puxam a via antes.

- [ ] **Passo 2: Ver falhar.** `bun test tests/web` e `bun run test:telas`.
- [ ] **Passo 3: Implementar.** Constantes, recorte de 19 px de raio a 300 px do topo e limites do mockup (via `rigidez .075, atrito .74`; curva `.09/.86`; onda `.12/.84`; canto `.1/.74`). Folha com até 520 px; lado a lado quando couberem duas mais 60 px. O texto da aba acompanha a rolagem (`sticky`), para existir em conversas longas. `requestAnimationFrame` só roda enquanto algo se move.
- [ ] **Passo 4: Ver passar**, conferir capturas em 1280 e 390 px (guardada, no meio e puxada) e medir com 100 comentários: o código de cada quadro do puxão leva menos de 4 ms.
- [ ] **Passo 5: Commit.** `feat: permite puxar a via interna`

---

### Task 4: Da fila para a ficha

**Files:**
- Create: `web/src/lib/transicao.ts`
- Modify: `web/src/lib/navegacao.svelte.ts`, `web/src/componentes/Tira.svelte`, `web/src/telas/Ficha.svelte`, `CLAUDE.md`, `README.md`
- Test: `tests/e2e/transicao.e2e.ts`

**Interfaces:**
- Consumes: `comMovimento`, `memoria` (lista "chamados")
- Produces: `trocarTela(mudar: () => Promise<void>, crescer: boolean): void`, usada por `navegacao` nas idas e voltas entre `/fila` e `/ficha/:id`; sem suporte do navegador, com movimento reduzido ou em outras telas, só chama `mudar`

- [ ] **Passo 1: Escrever os testes que falham**

| Teste | Verifica |
|---|---|
| a ficha clicada cresce até virar a tela | `document.startViewTransition` é chamada uma vez, e a ficha e a folha têm o mesmo `view-transition-name`; as outras fichas não têm nenhum |
| a folha já abre preenchida | com `/chamados/1` retido, número, título, descrição e situação vêm da fila, e a conversa mostra "Buscando" |
| voltar devolve a ficha ao lugar | a mesma transição, com rolagem e foco como na entrega 2 |
| o chamado saiu da divisória | após carimbar e voltar, a tela troca sem erro e o foco vai para o título |
| dois cliques rápidos em fichas diferentes | abre uma só, e um Voltar retorna à fila |
| clicar durante a transição | o clique na tela nova funciona |
| direto pelo endereço, movimento reduzido e navegador sem suporte | nenhuma transição; a tela funciona igual |

- [ ] **Passo 2: Ver falhar.** `bun run test:telas`.
- [ ] **Passo 3: Implementar.** 260 ms, `cubic-bezier(.3, .1, .2, 1)`; `::view-transition { pointer-events: none }`. O histórico muda na hora do clique, e a tela, dentro da transição. Quando `evento.hasUAVisualTransition` for verdadeiro no `popstate`, o navegador já animou: não animar de novo.
- [ ] **Passo 4: Ver passar.** Os três comandos de teste, e conferir a transição quadro a quadro em 1280 e 390 px.
- [ ] **Passo 5: Documentar.** `CLAUDE.md`: testes que gravam ficam em `tests/e2e/escrita/` e criam o próprio chamado; mudança confirmada pela API entra na tela por `consulta.mudar`; movimento consulta `comMovimento()`. `README.md`: uma linha sobre o atendimento.
- [ ] **Passo 6: Commit.** `feat: faz a ficha crescer a partir da fila`
